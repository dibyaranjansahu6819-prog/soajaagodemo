import HelixGallery from './helix-gallery.js';
import { galleryItems, galleryOptions } from './gallery.config.js';
import './helix-gallery.css';
import './hero.css';

const mount = document.querySelector('#hero-gallery');

if (mount) {
  new HelixGallery(mount, {
    ...galleryOptions,
    items: galleryItems
  });
}
