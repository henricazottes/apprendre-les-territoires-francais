// GitHub Pages sert 404.html pour toute adresse inconnue : c'est la page de repli de l'app,
// qui affiche alors la bonne route (un lien de quizz /q/<code>, par exemple).
import { copyFile } from 'node:fs/promises';

await copyFile('build/repli.html', 'build/404.html');
console.log('✓ build/404.html');
