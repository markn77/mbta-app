import { Polyline } from "react-leaflet";
import { ROUTE_COLORS } from "../../config/routes";

export default function RouteLine({ shape }) {
  return (
    <Polyline
      positions={shape.coordinates}
      pathOptions={{ color: ROUTE_COLORS[shape.routeId] ?? "gray", weight: 6 }}
    />
  );
}