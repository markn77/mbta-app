const BASE_URL = "https://api-v3.mbta.com";

export async function getStops(routes) {
    const response = await fetch(`${BASE_URL}/stops?filter[route]=${routes.join(",")}`);
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    const json = await response.json()
    return json.data;
}

export async function getCanonicalShapes(routes) {
  const response = await fetch(
    `${BASE_URL}/route_patterns?filter[route]=${routes.join(",")}&filter[canonical]=true&include=representative_trip.shape`
  );
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  const json = await response.json();
  const shapesById = Object.fromEntries(
    json.included.filter((r) => r.type === "shape").map((s) => [s.id, s])
  );

  return json.data
    .map((pattern) => {
      const tripId = pattern.relationships?.representative_trip?.data?.id;
      const trip = json.included.find((r) => r.type === "trip" && r.id === tripId);
      const shapeId = trip?.relationships?.shape?.data?.id;
      const shape = shapesById[shapeId];
      if (!shape) return null;
      return {
        routeId: pattern.relationships.route.data.id,
        shape,
      };
    })
    .filter(Boolean);
}

export async function getVehicles(routes) {
  const response = await fetch(`${BASE_URL}/vehicles?filter[route]=${routes.join(",")}`);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  const json = await response.json();
  return json.data;
}