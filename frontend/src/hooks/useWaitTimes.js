import { useEffect, useState } from "react";

const API_BASE = "http://localhost:3001/api/wait-times";

// Fetches JSON from the wait-times API whenever `path` changes.
// Pass null to skip fetching (e.g. before a stop is picked).
// The result remembers which path it belongs to, so loading is derived
// instead of being set inside the effect.
function useApi(path) {
  const [result, setResult] = useState({ path: null, data: null, error: null });

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    fetch(`${API_BASE}${path}`)
      .then((response) => {
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);
        return response.json();
      })
      .then((data) => !cancelled && setResult({ path, data, error: null }))
      .catch((err) => !cancelled && setResult({ path, data: null, error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [path]);

  const current = result.path === path;
  return {
    data: current ? result.data : null,
    error: current ? result.error : null,
    loading: Boolean(path) && !current,
  };
}

export function useWaitSummary() {
  return useApi("/summary");
}

export function useWaitStops() {
  return useApi("/stops");
}

export function useStopWaitTimes(routeId, stopId) {
  const path =
    routeId && stopId
      ? `/stop?route_id=${encodeURIComponent(routeId)}&stop_id=${encodeURIComponent(stopId)}`
      : null;
  return useApi(path);
}
