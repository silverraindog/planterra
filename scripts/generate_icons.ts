import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

async function generate() {
  const srcPath = path.resolve('src/assets/images/app_icon_1797524195366.jpg');
  const iconsDir = path.resolve('src-tauri/icons');
  if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
  }

  // 32x32.png
  await sharp(srcPath)
    .resize(32, 32)
    .toFile(path.join(iconsDir, '32x32.png'));

  // 128x128.png
  await sharp(srcPath)
    .resize(128, 128)
    .toFile(path.join(iconsDir, '128x128.png'));

  // 128x128@2x.png (256x256)
  await sharp(srcPath)
    .resize(256, 256)
    .toFile(path.join(iconsDir, '128x128@2x.png'));

  // icon.ico
  await sharp(srcPath)
    .resize(256, 256)
    .toFile(path.join(iconsDir, 'icon.ico'));

  // icon.icns
  await sharp(srcPath)
    .resize(256, 256)
    .toFile(path.join(iconsDir, 'icon.icns'));

  console.log('Successfully generated Tauri icons in src-tauri/icons/');
}

generate().catch(err => {
  console.error(err);
  process.exit(1);
});
