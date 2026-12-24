// Aplica o filtro fora da tela principal (cada worker cuida de uma faixa da foto).
import { aplicarLook } from "./look-foto.js";
onmessage = ({ data: { id, pixels, look, intensidade } }) => {
  aplicarLook(pixels, look, intensidade);
  postMessage({ id, pixels }, [pixels.buffer]);
};
