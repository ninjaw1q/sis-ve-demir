import './styles/retro.css';
import { Game } from './engine/Game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

if (canvas && uiRoot) {
  new Game(canvas, uiRoot);
}
