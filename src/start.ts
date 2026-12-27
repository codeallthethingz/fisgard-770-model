import { whileLoading } from './painted';
import './style.css';

// The page shows only the spinning mannequin until the 3D view is on the screen.
import('./main').then(({ openPage }) => whileLoading(openPage)).catch((error) => {
  document.getElementById('loading-text')!.textContent = 'The 3D view could not start. It needs a browser with WebGL turned on.';
  throw error;
});
