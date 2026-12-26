const gettextParser = require('gettext-parser');
const fs = require('fs');
const path = require('path');

// Function to compile .po file to .mo file
function compilePoToMo(poFilePath, moFilePath) {
    try {
        // Read and parse the .po file
        const poContent = fs.readFileSync(poFilePath, 'utf8');
        const po = gettextParser.po.parse(poContent);

        // Compile to .mo format
        const moBuffer = gettextParser.mo.compile(po);

        // Write the .mo file
        fs.writeFileSync(moFilePath, moBuffer);

        console.log(`✓ Compiled: ${path.basename(poFilePath)} → ${path.basename(moFilePath)}`);
        return true;
    } catch (error) {
        console.error(`✗ Error compiling ${poFilePath}:`, error.message);
        return false;
    }
}

// Get the languages directory (current directory where this script is)
const languagesDir = __dirname;

// Find all .po files and compile them
const poFiles = fs.readdirSync(languagesDir).filter(file => file.endsWith('.po'));

console.log('Compiling .po files to .mo format...\n');

let successCount = 0;
let failCount = 0;

poFiles.forEach(poFile => {
    const poPath = path.join(languagesDir, poFile);
    const moFile = poFile.replace('.po', '.mo');
    const moPath = path.join(languagesDir, moFile);

    if (compilePoToMo(poPath, moPath)) {
        successCount++;
    } else {
        failCount++;
    }
});

console.log(`\n=====================================`);
console.log(`Compilation complete!`);
console.log(`Successful: ${successCount}`);
console.log(`Failed: ${failCount}`);
console.log(`=====================================\n`);

process.exit(failCount > 0 ? 1 : 0);
