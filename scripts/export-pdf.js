const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

function getArg(name, fallback = null) {
    const index = process.argv.indexOf(name);
    if (index === -1) return fallback;
    return process.argv[index + 1] || fallback;
}

function resolveInputFile() {
    const input = process.argv[2];

    if (!input || input.startsWith('--')) {
        console.error('Erreur : indique le fichier HTML à exporter.');
        console.error('');
        console.error('Exemple :');
        console.error('  node scripts/export-pdf.js index.html');
        console.error('  node scripts/export-pdf.js presentations/kit-production.html --output kit.pdf');
        process.exit(1);
    }

    const inputPath = path.resolve(process.cwd(), input);

    if (!fs.existsSync(inputPath)) {
        console.error(`Erreur : fichier introuvable : ${inputPath}`);
        process.exit(1);
    }

    if (!inputPath.endsWith('.html')) {
        console.error('Erreur : le fichier source doit être un fichier .html');
        process.exit(1);
    }

    return inputPath;
}

function resolveOutputFile(inputPath) {
    const customOutput = getArg('--output') || getArg('-o');

    if (customOutput) {
        return path.resolve(process.cwd(), `out/${customOutput}`);
    }

    const parsed = path.parse(inputPath);
    return path.join(parsed.dir, `out/${parsed.name}.pdf`);
}

async function exportPdf() {
    const inputPath = resolveInputFile();
    const outputPath = resolveOutputFile(inputPath);

    const browser = await chromium.launch();

    try {
        const page = await browser.newPage({
            viewport: {
                width: 1240,
                height: 1754,
                deviceScaleFactor: 2,
            },
        });

        await page.goto(`file://${inputPath}`, {
            waitUntil: 'networkidle',
        });

        await page.emulateMedia({ media: 'print' });

        await page.pdf({
            path: outputPath,
            format: 'A4',
            printBackground: true,
            preferCSSPageSize: true,
            margin: {
                top: '0mm',
                right: '0mm',
                bottom: '0mm',
                left: '0mm',
            },
        });

        console.log(`PDF généré avec succès : ${outputPath}`);
    } catch (error) {
        console.error('Erreur pendant la génération du PDF :');
        console.error(error);
        process.exit(1);
    } finally {
        await browser.close();
    }
}

exportPdf();