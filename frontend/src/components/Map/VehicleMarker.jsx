import { Marker, Popup } from "react-leaflet";
import L from "leaflet";

function createTrainIcon(bearing = 0) {
  return L.divIcon({
    className: "",
    html: `
      <div
        style="
          width: 40px;
          height: 8px;
          background: black;
          border: 2px solid white;
          border-radius: 3px;
          transform: rotate(${bearing - 90}deg);
          transform-origin: center;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
        "
      ></div>
    `,
    iconSize: [22, 12],
    iconAnchor: [11, 6],
  });
}

export default function VehicleMarker({ vehicle }) {
  const updatedAt = vehicle.attributes.updated_at
    ? new Date(vehicle.attributes.updated_at).toLocaleTimeString()
    : "Unknown";
  return (
    <Marker
      position={[vehicle.attributes.latitude, vehicle.attributes.longitude]}
      icon={createTrainIcon(vehicle.attributes.bearing ?? 0)}
    >
      <Popup>
        <strong>Train {vehicle.attributes.label}</strong>
        <br />
        Status: {vehicle.attributes.current_status}
        <br />
        Bearing: {vehicle.attributes.bearing ?? "Unavailable"}
        <br />
        Last updated: {updatedAt}
        <br />
        Revenue: {vehicle.attributes.revenue ?? "Unknown"}
      </Popup>
    </Marker>
  );
}