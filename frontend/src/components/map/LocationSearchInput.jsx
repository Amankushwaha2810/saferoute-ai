import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Crosshair, Loader2, MapPin, Navigation, Search, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';

export default function LocationSearchInput({
  label,
  placeholder = 'Search city, address, or landmark...',
  value,
  onSelect,
  onUseGps,
  onPickOnMap,
  isPickingOnMap = false,
  gpsLoading = false,
  accent = 'cyan',
}) {
  const [query, setQuery] = useState(value?.name || '');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [searchError, setSearchError] = useState('');
  const containerRef = useRef(null);
  const skipNextFetchRef = useRef(false);
  const lastSyncedKeyRef = useRef(
    value ? `${value.lat}:${value.lng}:${value.name}` : ''
  );

  // Sync only when external value genuinely changes (GPS, Map click, Swap, Saved location)
  useEffect(() => {
    const nextKey = value ? `${value.lat}:${value.lng}:${value.name}` : '';
    if (nextKey && nextKey !== lastSyncedKeyRef.current) {
      lastSyncedKeyRef.current = nextKey;
      skipNextFetchRef.current = true;
      setQuery(value.display_name || value.name || '');
    } else if (!value && lastSyncedKeyRef.current) {
      lastSyncedKeyRef.current = '';
      skipNextFetchRef.current = true;
      setQuery('');
    }
  }, [value]);

  useEffect(() => {
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchError('');
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError('');
      try {
        const res = await apiRequest(`/geocode/search?q=${encodeURIComponent(trimmed)}&limit=6`);
        setSuggestions(res.results || []);
        setOpen(true);
      } catch (err) {
        setSearchError(err.message || 'Search unavailable');
      } finally {
        setSearching(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [query]);

  function handleSelectItem(item) {
    const selected = {
      name: item.short_name || item.display_name,
      display_name: item.display_name,
      area: item.area || '',
      lat: item.lat,
      lng: item.lng,
    };
    lastSyncedKeyRef.current = `${selected.lat}:${selected.lng}:${selected.name}`;
    skipNextFetchRef.current = true;
    setQuery(item.display_name || item.short_name);
    setOpen(false);
    setSuggestions([]);
    onSelect(selected);
  }

  function handleBlur() {
    // Wait briefly so dropdown mousedown/click wins before auto-selecting top match
    setTimeout(() => {
      if (!containerRef.current?.contains(document.activeElement)) {
        setOpen(false);
        const trimmed = query.trim();
        const matchesCommitted =
          value &&
          (trimmed === value.name || trimmed === value.display_name);
        if (!matchesCommitted && suggestions.length > 0 && trimmed.length >= 2) {
          handleSelectItem(suggestions[0]);
        }
      }
    }, 180);
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && open && suggestions.length > 0) {
      e.preventDefault();
      handleSelectItem(suggestions[0]);
    }
  }

  function clearInput() {
    lastSyncedKeyRef.current = '';
    skipNextFetchRef.current = true;
    setQuery('');
    setSuggestions([]);
    setOpen(false);
    onSelect(null);
  }

  const ringCls =
    accent === 'emerald'
      ? 'focus-within:border-emerald-400/70 focus-within:ring-emerald-400/20'
      : 'focus-within:border-cyan-400/70 focus-within:ring-cyan-400/20';

  const isCommitted = Boolean(value?.lat != null && value?.lng != null);

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <div className="mb-1.5 flex items-center justify-between">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
            {label}
          </label>
          {isCommitted && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
              <CheckCircle2 className="h-3 w-3" /> Selected
            </span>
          )}
        </div>
      )}

      <div
        className={`flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-navy-900/90 px-3 py-2 transition focus-within:ring-2 ${ringCls}`}
      >
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
        />

        {searching && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-cyan-400" />}

        {query && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={clearInput}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Clear"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {onUseGps && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onUseGps}
            disabled={gpsLoading}
            title="Use current GPS location"
            className="flex shrink-0 items-center gap-1 rounded-lg bg-cyan-500/15 px-2 py-1 text-xs font-medium text-cyan-300 transition hover:bg-cyan-500/25 disabled:opacity-50"
          >
            {gpsLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Navigation className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">GPS</span>
          </button>
        )}

        {onPickOnMap && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onPickOnMap}
            title="Click on map to pick location"
            className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition ${
              isPickingOnMap
                ? 'bg-amber-500 text-navy-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{isPickingOnMap ? 'Picking...' : 'Map'}</span>
          </button>
        )}
      </div>

      {open && (suggestions.length > 0 || searchError) && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-700 bg-navy-900 shadow-2xl">
          {searchError && <div className="px-3 py-2 text-xs text-red-300">{searchError}</div>}
          {suggestions.map((item) => (
            <button
              key={item.place_id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleSelectItem(item)}
              className="flex w-full items-start gap-2.5 border-b border-slate-800/70 px-3 py-2.5 text-left transition last:border-none hover:bg-navy-800"
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-100">{item.short_name}</p>
                <p className="line-clamp-1 text-xs text-slate-400">{item.display_name}</p>
              </div>
            </button>
          ))}
          <div className="border-t border-slate-800 bg-navy-950/60 px-3 py-1 text-[10px] text-slate-500">
            Click a suggestion or press Enter to lock location
          </div>
        </div>
      )}
    </div>
  );
}
