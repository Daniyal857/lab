// Makes the piano's notes away from the page, so the garden never misses a frame.
import { note, NOTES } from './piano.js';

self.onmessage = () => {
  for (const f of NOTES) {
    const data = note(f);
    self.postMessage({ f, data }, [data.buffer]);
  }
};
