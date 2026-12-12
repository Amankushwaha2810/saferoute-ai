import { pointToPolylineMeters } from './osrm.js';
import { extractRouteOsmSignals } from './overpass.js';

const WEIGHTS = {
  streetLighting: 0.30,
  publicActivity: 0.20,
  communityReports: 0.30,
  roadAccessibility: 0.10,
  publicFacilities: 0.10,
};

const SEVERITY_PENALTY = {
  Low: 7,
  Medium: 14,
  High: 24,
  Critical: 35,
};

function clamp(val, min = 0, max = 100) {
  return Math.max(min, Math.min(max, val));
}

function getSafetyLabel(score, confidence) {
  if (confidence === 'Insufficient' || score === null) return 'Insufficient data';
  if (score >= 70) return 'Higher assessed safety';
  if (score >= 45) return 'Moderate assessed safety';
  return 'Lower assessed safety';
}

function evaluateReportCorridor(routeCoords, allNearbyReports) {
  const corridorReports = [];
  for (const rep of allNearbyReports) {
    const dist = pointToPolylineMeters(rep.latitude, rep.longitude, routeCoords);
    if (dist <= 280) {
      corridorReports.push({ ...rep, distanceFromRouteMeters: Math.round(dist) });
    }
  }

  const verified = corridorReports.filter((r) => r.status === 'Verified');
  const unverified = corridorReports.filter((r) => r.status === 'Pending' || r.status === 'Under Review');

  let penalty = 0;
  for (const r of verified) {
    const base = SEVERITY_PENALTY[r.severity] || 12;
    const ageDays = Math.max(0, (Date.now() - new Date(r.incident_time).getTime()) / 86400000);
    const recencyWeight = ageDays <= 7 ? 1.0 : ageDays <= 30 ? 0.7 : 0.45;
    penalty += base * recencyWeight;
  }
  // Pending/Under Review reports have a smaller informational weight and are clearly separated in UI
  for (const r of unverified) {
    const base = (SEVERITY_PENALTY[r.severity] || 10) * 0.35;
    penalty += base;
  }

  return {
    corridorReports,
    verifiedCount: verified.length,
    unverifiedCount: unverified.length,
    lightingReportCount: corridorReports.filter((r) => r.category === 'Poor street lighting').length,
    roadReportCount: corridorReports.filter((r) => r.category === 'Road obstruction' || r.category === 'Road damage').length,
    score: clamp(Math.round(100 - penalty)),
  };
}

export function analyzeRouteSafety({ route, osmContext, nearbyReports, mode }) {
  const coords = route.geometry.coordinates;
  const routeKm = Math.max(0.3, route.distance / 1000);
  const osm = extractRouteOsmSignals(coords, osmContext);
  const reportsEval = evaluateReportCorridor(coords, nearbyReports);
  const limitations = [];

  // A. STREET LIGHTING (30%)
  let lightingScore = null;
  let lightingStatus = 'Insufficient data';
  let lightingSummary = 'No OpenStreetMap streetlight tags available for this corridor.';

  const totalLitTags = osm.litYesWays + osm.litNoWays;
  if (osm.osmAvailable && (totalLitTags > 0 || osm.streetLamps > 0 || reportsEval.lightingReportCount > 0)) {
    const litRatio = totalLitTags > 0 ? osm.litYesWays / totalLitTags : null;
    let base = litRatio !== null ? litRatio * 80 + Math.min(20, osm.streetLamps * 2) : Math.min(75, 45 + osm.streetLamps * 5);
    base -= reportsEval.lightingReportCount * 16;
    lightingScore = clamp(Math.round(base));
    lightingStatus = totalLitTags >= 3 || osm.streetLamps >= 3 ? 'Measured' : 'Partial OSM data';
    lightingSummary = `${osm.litYesWays} lit segments, ${osm.litNoWays} unlit segments, ${osm.streetLamps} mapped street lamps` +
      (reportsEval.lightingReportCount > 0 ? `, ${reportsEval.lightingReportCount} poor-lighting report(s)` : '');
  } else {
    limitations.push('Street lighting data from OpenStreetMap is sparse or unavailable on this route; missing tags are not treated as lit or unlit.');
  }

  // B. PUBLIC ACTIVITY (20%)
  let activityScore = null;
  let activityStatus = 'Insufficient data';
  let activitySummary = 'OpenStreetMap activity indicator data unavailable.';

  if (osm.osmAvailable) {
    const densityPerKm = osm.activityIndicators.length / routeKm;
    activityScore = clamp(Math.round(30 + Math.min(65, densityPerKm * 18)));
    activityStatus = osm.activityIndicators.length > 0 ? 'Measured' : 'Low mapped amenities';
    activitySummary = `${osm.activityIndicators.length} mapped transit stops / public amenities within 250m (indicators only, not proof of safety).`;
  } else {
    limitations.push('Public activity indicator query via OpenStreetMap Overpass was unavailable.');
  }

  // C. COMMUNITY SAFETY REPORTS (30%)
  // Always available from SafeRoute DB, though zero reports does NOT guarantee safety — note confidence honestly
  const communityScore = reportsEval.score;
  const communityStatus =
    reportsEval.verifiedCount > 0 || reportsEval.unverifiedCount > 0
      ? 'Community records present'
      : 'No nearby reports';
  const communitySummary =
    `${reportsEval.verifiedCount} verified and ${reportsEval.unverifiedCount} pending/under-review report(s) within 280m.`;
  if (reportsEval.corridorReports.length === 0) {
    limitations.push('Absence of community safety reports along this corridor does not guarantee the area is safe.');
  }

  // D. ROAD ACCESSIBILITY (10%)
  const rp = route.roadProfile || { keyStreets: [], arterialSharePct: 70, intersectionCount: 0, tunnelCount: 0 };
  const roadPenalty = reportsEval.roadReportCount * 22;
  const sidewalkBonus = osm.osmAvailable ? Math.min(18, osm.sidewalkTaggedWays * 4) : 0;
  const arterialBonus = rp.arterialSharePct >= 75 ? 6 : rp.arterialSharePct < 45 ? -8 : 0;
  const roadScore = clamp(Math.round(70 + sidewalkBonus + arterialBonus - roadPenalty));
  const roadStatus = reportsEval.roadReportCount > 0 ? 'Hazards reported' : 'Estimated from OSRM';
  const roadConditionLabel =
    reportsEval.roadReportCount > 0
      ? `Caution: ${reportsEval.roadReportCount} road damage/obstruction report(s)`
      : rp.arterialSharePct >= 70
      ? 'Mostly named main/arterial roads'
      : 'Mix of inner & connector streets';
  const roadSummary =
    `${roadConditionLabel} (${rp.arterialSharePct}% named roads, ${rp.intersectionCount} intersections)` +
    (osm.osmAvailable && osm.sidewalkTaggedWays > 0 ? `, ${osm.sidewalkTaggedWays} sidewalk-tagged way(s)` : '');

  // E. PUBLIC FACILITIES (10%)
  let facilitiesScore = null;
  let facilitiesStatus = 'Insufficient data';
  let facilitiesSummary = 'Public facility proximity unavailable.';
  if (osm.osmAvailable) {
    const count = osm.publicFacilities.length;
    facilitiesScore = clamp(Math.round(count === 0 ? 35 : 50 + Math.min(50, count * 15)));
    facilitiesStatus = count > 0 ? 'Measured' : 'None mapped nearby';
    const policeCount = osm.publicFacilities.filter((f) => f.type === 'police').length;
    const medicalCount = osm.publicFacilities.filter((f) => f.type !== 'police').length;
    facilitiesSummary = `${policeCount} police station(s) and ${medicalCount} hospital/clinic(s) mapped within 250m.`;
  } else {
    limitations.push('Nearby police/hospital proximity data from Overpass was unavailable.');
  }

  // Normalize weights across factors that actually have data (never treat missing data as 0 or 100)
  const factorList = [
    { key: 'streetLighting', label: 'Street Lighting', weight: WEIGHTS.streetLighting, score: lightingScore, status: lightingStatus, summary: lightingSummary },
    { key: 'publicActivity', label: 'Public Activity Indicators', weight: WEIGHTS.publicActivity, score: activityScore, status: activityStatus, summary: activitySummary },
    { key: 'communityReports', label: 'Community Safety Reports', weight: WEIGHTS.communityReports, score: communityScore, status: communityStatus, summary: communitySummary },
    { key: 'roadAccessibility', label: 'Road Accessibility', weight: WEIGHTS.roadAccessibility, score: roadScore, status: roadStatus, summary: roadSummary },
    { key: 'publicFacilities', label: 'Public Facilities', weight: WEIGHTS.publicFacilities, score: facilitiesScore, status: facilitiesStatus, summary: facilitiesSummary },
  ];

  let activeWeightSum = 0;
  let weightedScoreSum = 0;
  for (const f of factorList) {
    if (f.score !== null) {
      activeWeightSum += f.weight;
      weightedScoreSum += f.score * f.weight;
    }
  }

  let confidence = 'Low';
  if (activeWeightSum >= 0.95 && (totalLitTags > 0 || osm.streetLamps > 0)) confidence = 'High';
  else if (activeWeightSum >= 0.65) confidence = 'Medium';
  else if (activeWeightSum < 0.35) confidence = 'Insufficient';

  const normalizedScore = activeWeightSum > 0 ? Math.round(weightedScoreSum / activeWeightSum) : null;
  const safetyLabel = getSafetyLabel(normalizedScore, confidence);

  return {
    safetyScore: normalizedScore,
    safetyLabel,
    confidence,
    assessedAt: new Date().toISOString(),
    dataSources: [
      'OSRM Road Network',
      ...(osm.osmAvailable ? ['OpenStreetMap Overpass API'] : []),
      'SafeRoute Community Reports DB',
    ],
    limitations,
    breakdown: factorList,
    roadConditions: {
      conditionLabel: roadConditionLabel,
      keyStreets: rp.keyStreets,
      arterialSharePct: rp.arterialSharePct,
      intersectionCount: rp.intersectionCount,
      tunnelCount: rp.tunnelCount,
      lightingIssuesCount: reportsEval.lightingReportCount,
      roadIssuesCount: reportsEval.roadReportCount,
    },
    metrics: {
      verifiedReportsCount: reportsEval.verifiedCount,
      unverifiedReportsCount: reportsEval.unverifiedCount,
      totalReportsCount: reportsEval.corridorReports.length,
      publicFacilitiesCount: osm.publicFacilities.length,
      activityIndicatorsCount: osm.activityIndicators.length,
      litYesWays: osm.litYesWays,
      litNoWays: osm.litNoWays,
      streetLamps: osm.streetLamps,
      osmAvailable: osm.osmAvailable,
    },
    corridorReports: reportsEval.corridorReports,
    publicFacilities: osm.publicFacilities,
  };
}

export function rankAndRecommendRoutes(analyzedRoutes, preference = 'Balanced') {
  if (!analyzedRoutes.length) return [];

  const minDur = Math.min(...analyzedRoutes.map((r) => r.duration));
  const maxDur = Math.max(...analyzedRoutes.map((r) => r.duration));
  const minDist = Math.min(...analyzedRoutes.map((r) => r.distance));
  const maxDist = Math.max(...analyzedRoutes.map((r) => r.distance));

  const fastestId = [...analyzedRoutes].sort((a, b) => a.duration - b.duration)[0].index;
  const shortestId = [...analyzedRoutes].sort((a, b) => a.distance - b.distance)[0].index;
  const safestId = [...analyzedRoutes].sort((a, b) => (b.safety.safetyScore ?? -1) - (a.safety.safetyScore ?? -1))[0].index;

  const scored = analyzedRoutes.map((r) => {
    const sScore = r.safety.safetyScore ?? 50;
    const durNorm = maxDur === minDur ? 100 : 100 - ((r.duration - minDur) / (maxDur - minDur)) * 100;
    const distNorm = maxDist === minDist ? 100 : 100 - ((r.distance - minDist) / (maxDist - minDist)) * 100;

    let composite;
    if (preference === 'Safety First') {
      composite = sScore * 0.78 + durNorm * 0.14 + distNorm * 0.08;
    } else if (preference === 'Time Saving') {
      composite = durNorm * 0.72 + distNorm * 0.13 + sScore * 0.15;
    } else {
      // Balanced
      composite = sScore * 0.50 + durNorm * 0.35 + distNorm * 0.15;
    }

    const tags = [];
    if (r.index === safestId) tags.push('Safer Recommended');
    if (r.index === fastestId) tags.push('Fastest');
    if (r.index === shortestId) tags.push('Shortest');

    let primaryLabel = 'Alternative Route';
    if (r.index === safestId) primaryLabel = 'Safer Recommended Route';
    else if (r.index === fastestId) primaryLabel = 'Fastest Route';
    else if (r.index === shortestId) primaryLabel = 'Shortest Route';

    return {
      ...r,
      compositeScore: Math.round(composite * 10) / 10,
      primaryLabel,
      tags,
    };
  });

  scored.sort((a, b) => b.compositeScore - a.compositeScore);
  const fastestRoute = analyzedRoutes.find((r) => r.index === fastestId);

  return scored.map((r, rankIdx) => {
    const isRecommended = rankIdx === 0;
    const extraMinutes = fastestRoute ? Math.round((r.duration - fastestRoute.duration) / 60) : 0;
    const m = r.safety.metrics;

    let explanation = '';
    if (isRecommended) {
      if (preference === 'Safety First') {
        explanation =
          `Recommended for Safety First: highest assessed safety score (${r.safety.safetyScore ?? 'N/A'}/100, ${r.safety.safetyLabel}) ` +
          `with ${m.verifiedReportsCount} verified safety report(s) and ${m.publicFacilitiesCount} mapped public facilities` +
          (extraMinutes > 0 ? `, adding ~${extraMinutes} min vs fastest route.` : '.');
      } else if (preference === 'Time Saving') {
        explanation =
          `Recommended for Time Saving: estimated ${Math.round(r.duration / 60)} min travel time. ` +
          (m.verifiedReportsCount > 0
            ? `Caution: ${m.verifiedReportsCount} verified safety report(s) exist along this corridor.`
            : `Assessed safety: ${r.safety.safetyLabel} (${r.safety.safetyScore ?? 'N/A'}/100).`);
      } else {
        explanation =
          `Recommended Balanced option: combines ${r.safety.safetyLabel.toLowerCase()} (${r.safety.safetyScore ?? 'N/A'}/100) ` +
          `with ${Math.round(r.duration / 60)} min travel time and ${m.activityIndicatorsCount} mapped activity indicators.`;
      }
    } else {
      explanation = `${r.primaryLabel}: ${(r.distance / 1000).toFixed(2)} km, ~${Math.round(r.duration / 60)} min, ` +
        `${m.verifiedReportsCount} verified report(s), ${m.publicFacilitiesCount} public facilities.`;
    }

    return {
      ...r,
      isRecommended,
      recommendationReason: explanation,
    };
  });
}
