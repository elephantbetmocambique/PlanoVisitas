// Reduz a foto no telemóvel antes de enviar (≈100-200 KB em vez de vários MB) e corrige a rotação.
const MAX = 1280, QUALIDADE = 0.7, LIMITE = 25 * 1024 * 1024;

const carregarImg = file => new Promise((ok, mau) => {
  const u = URL.createObjectURL(file), i = new Image();
  i.onload = () => { URL.revokeObjectURL(u); ok(i); };
  i.onerror = () => { URL.revokeObjectURL(u); mau(new Error('Não foi possível ler esta imagem. Tenta outra foto.')); };
  i.src = u;
});

export async function prepararFoto(file) {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name))
    throw new Error('O ficheiro escolhido não é uma imagem.');
  if (file.size > LIMITE) throw new Error('A foto é demasiado grande (máximo 25 MB).');
  let img;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { img = await carregarImg(file); }
  const esc = Math.min(1, MAX / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * esc)); c.height = Math.max(1, Math.round(img.height * esc));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);          // PNG com transparência
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', QUALIDADE));
  if (!blob) throw new Error('Não foi possível preparar a foto. Tenta outra.');
  return blob;
}
