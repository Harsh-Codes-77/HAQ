const fs = require('fs');
const path = require('path');

function replaceInDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    if (file === 'node_modules' || file === '.next') continue;
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      replaceInDir(fullPath);
    } else if (fullPath.endsWith('.tsx') || fullPath.endsWith('.ts')) {
      let content = fs.readFileSync(fullPath, 'utf8');
      let changed = false;

      // Simplest replace: find "gsap.from(" and if it has "opacity: 0", rewrite to gsap.fromTo
      // Actually finding "gsap.from("
      if (content.includes('gsap.from(') && content.includes('opacity: 0')) {
        let lines = content.split('\n');
        for (let i=0; i<lines.length; i++) {
          if (lines[i].includes('gsap.from(') && lines[i].includes('opacity: 0')) {
             if (lines[i].includes('y: ')) {
               lines[i] = lines[i].replace(/gsap\.from\(([^,]+),\s*\{\s*y:\s*(-?\d+),\s*opacity:\s*0,\s*(.*)\}\)/, 'gsap.fromTo($1, { y: $2, opacity: 0 }, { y: 0, opacity: 1, $3})');
             } else if (lines[i].includes('x: ')) {
               lines[i] = lines[i].replace(/gsap\.from\(([^,]+),\s*\{\s*x:\s*(-?\d+),\s*opacity:\s*0,\s*(.*)\}\)/, 'gsap.fromTo($1, { x: $2, opacity: 0 }, { x: 0, opacity: 1, $3})');
             } else {
               lines[i] = lines[i].replace(/gsap\.from\(([^,]+),\s*\{\s*opacity:\s*0,\s*(.*)\}\)/, 'gsap.fromTo($1, { opacity: 0 }, { opacity: 1, $2})');
             }
             changed = true;
          }
        }
        content = lines.join('\n');
      }

      if (changed) {
        fs.writeFileSync(fullPath, content);
        console.log('Fixed', fullPath);
      }
    }
  }
}

replaceInDir('/home/harsh/Documents/HAQ/frontend/app/(dashboard)');
