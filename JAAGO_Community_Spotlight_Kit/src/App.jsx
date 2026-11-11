import React from 'react';
import CommunitySpotlight from './components/CommunitySpotlight.jsx';
import { communityContributors } from './data/communityContributors.js';

export default function App() {
  const handleReplies = (contributor) => {
    // Replace this with your discussion modal or route.
    window.location.hash = `replies-${contributor.id}`;
    window.alert(`Connect the replies panel for ${contributor.name} here.`);
  };

  const handleProfile = (contributor) => {
    // In your app, replace this with navigate(`/community/${contributor.id}`).
    window.alert(`Connect the profile route for ${contributor.name} here.`);
  };

  return (
    <main className="demo-page">
      <CommunitySpotlight
        contributors={communityContributors}
        onReply={handleReplies}
        onViewProfile={handleProfile}
        viewAllHref="#all-contributors"
      />
      <p className="demo-note">Demo profiles and engagement counts. Replace them with verified JAAGO community data before publishing.</p>
    </main>
  );
}
