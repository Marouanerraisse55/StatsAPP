// After `expo export -p web`: make deep links work on GitHub Pages (single-page app fallback).
import { copyFileSync, writeFileSync } from 'node:fs';

copyFileSync('dist/index.html', 'dist/404.html');
writeFileSync('dist/.nojekyll', ''); // serve the _expo/ folder as-is
console.log('dist/404.html and dist/.nojekyll written');
