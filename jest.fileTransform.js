const path = require('path');

// Turns an imported file, such as Markdown, into its file name.
module.exports = {
  process(sourceText, sourcePath) {
    const fileName = JSON.stringify(path.basename(sourcePath));
    return { code: `module.exports = ${fileName};` };
  }
};
