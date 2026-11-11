import SubmissionGalleryCoverflow from './components/SubmissionGalleryCoverflow';
import { demoGalleryItems } from './data/demoGalleryItems';

export default function App() {
  return (
    <main className="demo-page">
      <SubmissionGalleryCoverflow
        items={demoGalleryItems}
        viewAllHref="#all-submissions"
        onItemSelect={(item) => {
          // Demo action: connect this callback to your existing detail modal or route.
          console.info('Selected submission:', item.title);
        }}
      />
      <p className="demo-note">Demo thumbnails are cropped from the supplied JAAGO reference screenshot. Replace them with your original project image assets when integrating.</p>
    </main>
  );
}
