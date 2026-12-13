const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const context=vm.createContext({});
context.window=context;
for(const path of ['vendor/markdown-it.min.js','vendor/katex.min.js','guide-format.js']){
 vm.runInContext(fs.readFileSync('public/study-assets/'+path,'utf8'),context);
}
function render(value,mode='block'){
 const element={};
 context.StudyGuideFormat[mode](element,value);
 return element.innerHTML;
}
test('guide displays formatted Markdown and inline and display LaTeX',()=>{
 const output=render(['**Bold** and *italic*.', '- One', '- Two','',
  String.raw`Inline $x_1^2$ and \(\frac{7}{8}\).`,'','$$',String.raw`\sqrt{9}=3`,'$$','',
  String.raw`\[y=2x\]`].join('\n'));
 assert.match(output,/<strong>Bold<\/strong>/);
 assert.match(output,/<em>italic<\/em>/);
 assert.match(output,/<ul>/);
 assert.match(output,/<msubsup>/);
 assert.match(output,/<mfrac>/);
 assert.match(output,/<msqrt>/);
 assert.equal((output.match(/class="guide-math-display"/g)||[]).length,2);
 assert.match(render(String.raw`Use \`$x$\` as code`.replaceAll('\\`','`')),/<code>\$x\$<\/code>/);
});
test('guide formatting escapes raw HTML and blocks unsafe destinations',()=>{
 const output=render('<img src=x onerror=alert(1)> [bad](javascript:alert(1))');
 assert.doesNotMatch(output,/<img|href="javascript:/i);
 assert.match(output,/&lt;img/);
 assert.doesNotMatch(render(String.raw`$\href{javascript:alert(1)}{text}$`,'inline'),/<a\s/i);
 assert.match(render('Costs $12 and $15.'),/\$12 and \$15/);
});
