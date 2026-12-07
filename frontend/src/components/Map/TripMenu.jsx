import { useState } from "react";
import "./css/TripMenu.css"

export default function TripMenu({ view, onSelectView }) {
  const [isOpen, setIsOpen] = useState(false);

  function handleSelect(nextView) {
    onSelectView(nextView)
    setIsOpen(false);
  }

  return (
    <div className="trip-menu">
      <button
        className={`hamburger-button ${isOpen ? "open" : ""}`}
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Toggle menu"
      >
        <span />
        <span />
        <span />
      </button>
      {isOpen && (
        <div className="menu-panel">
            <button className="menu-item">Plan Trip</button>
            <button 
              className={`menu-item ${view === "map" ? "active" : ""}`}
              onClick={() => handleSelect("map")}
            >
              Live Map
            </button>
            <button 
              className={`menu-item ${view === "stats" ? "active" : ""}`}
              onClick={() => handleSelect("stats")}
            >
              Wait Times
            </button>
        </div>
        )}
    </div>
  );
}