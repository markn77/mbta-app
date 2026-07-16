import { CircleMarker, Popup } from "react-leaflet";

export default function StopMarker({ stop }) {
  return (
    <CircleMarker
      center={[stop.attributes.latitude, stop.attributes.longitude]}
      radius={6}
      pathOptions={{
        color: "black",
        fillColor: "white",
        fillOpacity: 1,
        weight: 2,
      }}
    >
      <Popup>
        <strong>{stop.attributes.name}</strong>
      </Popup>
    </CircleMarker>
  );
}