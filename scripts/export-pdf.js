const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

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

function ensureOutputDir(outputPath) {
    const outputDir = path.dirname(outputPath);

    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
}

async function inlineLocalCss(page, inputPath) {
    const inputDir = path.dirname(inputPath);

    const cssLinks = await page.$$eval('link[rel="stylesheet"]', links =>
        links
            .map(link => link.getAttribute('href'))
            .filter(Boolean)
            .filter(href => !href.startsWith('http://') && !href.startsWith('https://'))
    );

    for (const href of cssLinks) {
        const cssPath = path.resolve(inputDir, href);

        if (!fs.existsSync(cssPath)) {
            console.warn(`CSS introuvable, ignoré : ${cssPath}`);
            continue;
        }

        const cssContent = fs.readFileSync(cssPath, 'utf8');

        await page.addStyleTag({
            content: cssContent,
        });

        console.log(`CSS intégré : ${cssPath}`);
    }
}

async function exportPdf() {
    const inputPath = resolveInputFile();
    const outputPath = resolveOutputFile(inputPath);

    ensureOutputDir(outputPath);

    const browser = await chromium.launch();

    try {
        const page = await browser.newPage({
            viewport: {
                width: 1240,
                height: 1754,
                deviceScaleFactor: 2,
            },
        });

        page.on('requestfailed', request => {
            console.warn(`Ressource non chargée : ${request.url()}`);
        });

        await page.goto(pathToFileURL(inputPath).href, {
            waitUntil: 'networkidle',
        });

        await inlineLocalCss(page, inputPath);

        await page.emulateMedia({ media: 'print' });

        await page.evaluateHandle('document.fonts.ready');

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