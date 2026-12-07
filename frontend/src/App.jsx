import { useState } from "react";
import TransitMap from "./components/Map/TransitMap";
import WaitTimeDashboard from "./components/Dashboard/WaitTimeDashboard";
import TripMenu from "./components/Map/TripMenu";

function App() {
  const [view, setView] = useState("map");

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TripMenu view={view} onSelectView={setView} />

      <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
        {view === "map" ? <TransitMap /> : <WaitTimeDashboard />}
      </div>
    </div>
  );
}

export default App;