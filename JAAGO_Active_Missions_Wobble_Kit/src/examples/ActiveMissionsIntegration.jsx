"use client";

import { useWobbleCardEnter } from "../hooks/useWobbleCardEnter";

/**
 * Integration pattern only. Replace the placeholder card body with the
 * existing JAAGO Active Missions card JSX; do not rebuild the card design.
 */
export default function ActiveMissionsIntegration({ missions, renderMissionCard }) {
  const missionsRevealRef = useWobbleCardEnter();

  return (
    <section ref={missionsRevealRef} className="active-missions-section">
      {/* Keep the existing Active Missions heading and View all missions link. */}
      <div className="active-missions-grid">
        {missions.map((mission) => (
          <article className="mission-card" key={mission.id}>
            {renderMissionCard(mission)}
          </article>
        ))}
      </div>
    </section>
  );
}
