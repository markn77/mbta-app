import { MapContainer, TileLayer } from "react-leaflet";
import { ROUTES } from "../../config/routes";
import { useStops } from "../../hooks/useStops";
import { useRoutePatterns } from "../../hooks/useRoutePatterns";
import { useVehicles } from "../../hooks/useVehicles";
import { useMapZoom } from "../../hooks/useMapZoom";
import RouteLine from "./RouteLine";
import StopMarker from "./StopMarker";
import VehicleMarker from "./VehicleMarker";
import "./css/TransitMap.css";

export default function TransitMap() {
  const stops = useStops(ROUTES);
  console.log(stops)
  const shapes = useRoutePatterns(ROUTES);
  const {vehicles, lastUpdated} = useVehicles(ROUTES);
  const [zoom, ZoomWatcher] = useMapZoom(12);

  return (
    <div className="map-container">
      <MapContainer
        center={[42.3601, -71.0589]}
        zoom={12}
        style={{ height: "100%", width: "100%" }}
      >
        <ZoomWatcher />
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {shapes.map((shape) => (
          <RouteLine key={shape.id} shape={shape} />
        ))}

        {stops.map((stop) => (
          <StopMarker key={stop.id} stop={stop} />
        ))}

        {zoom >= 13 &&
          vehicles.map((vehicle) => (
            <VehicleMarker key={vehicle.id} vehicle={vehicle} />
          ))}
      </MapContainer>
    </div>
  );
}