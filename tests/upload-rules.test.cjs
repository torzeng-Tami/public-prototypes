const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../docs/product-spec-config/model.js');
const file=(name,size=1)=>({name,size});
const MB=1024*1024;
const field=(type,props={})=>({...M.field('cert','测试上传','test_upload',type,true),...props});
test('独立附件、独立图片及任填组合保留旧格式、数量和大小规则',()=>{
  const attachment=M.uploadRule(field('attachment'),'file'),image=M.uploadRule(field('image',{maxCount:8}),'image');
  assert.deepEqual([attachment.formats,attachment.maxCount,attachment.maxSizeMb],[['.xls','.xlsx','.doc','.docx','.pdf'],1,90]);
  assert.deepEqual([image.formats,image.maxCount,image.maxSizeMb],[['.jpg','.jpeg','.png'],8,20]);
  const combo=M.anyFillConfig(field('anyfill',{anyFillKinds:['file','image'],anyFillFormats:{file:'custom、PDF',image:'WEBP'}}));
  assert.deepEqual(combo.rules.file.formats,['.custom','.pdf']);assert.equal(combo.rules.image.maxCount,5);
});
test('共用校验按上限检查最后扩展名、数量及单文件大小',()=>{
  const rule=M.uploadRule(field('attachment',{uploadRules:{file:{formats:['.PDF','.doc'],maxCount:2,maxSizeMb:1}}}),'file');
  assert.deepEqual(rule.errors,[]);assert.equal(M.validateUploadFiles(rule,[file('report.PDF',MB),file('a.doc',MB)]),'');
  assert.match(M.validateUploadFiles(rule,[file('a.pdf.exe')]),/仅支持/);
  assert.match(M.validateUploadFiles(rule,[file('a.pdf'),file('b.pdf'),file('c.pdf')]),/最多上传 2/);
  assert.match(M.validateUploadFiles(rule,[file('a.pdf',MB+1)]),/不能超过 1 MB/);
});
test('任填组合独立校验图片和不限格式；不限扩展名仍校验数量和大小',()=>{
  const f=field('anyfill',{anyFillKinds:['image','unrestricted'],uploadRules:{image:{formats:['.png'],maxCount:2,maxSizeMb:2},unrestricted:{maxCount:3,maxSizeMb:1}}});
  assert.equal(M.validateAnyFill(f,{image:[file('a.png',2*MB),file('b.png')]}).ok,true);
  assert.equal(M.validateAnyFill(f,{image:[file('a.png',2*MB+1)],unrestricted:[file('README',MB)]}).ok,true);
  assert.equal(M.validateAnyFill(f,{unrestricted:[file('README',MB+1)]}).ok,false);
  assert.equal(M.validateAnyFill(f,{unrestricted:Array(4).fill(file('README'))}).ok,false);
});
test('空格式、非法输入或超上限的模板保存被拒绝，合法规则复用后仍生效',()=>{
  const make=(rule)=>field('image',{uploadRules:{image:rule}});
  for(const rule of [{formats:[]},{formats:['.pdf']},{formats:['.png'],maxCount:0},{formats:['.png'],maxCount:2.5},{formats:['.png'],maxSizeMb:''},{formats:['.png'],maxSizeMb:21}]){
    assert(M.validate([make(rule)]).length>0);
  }
  const s=M.seedTemplates(),t=s.templates[0],f=make({formats:['PNG'],maxCount:3,maxSizeMb:4});
  const saved=M.saveSpec(s,{...t,fields:[f]}).templates.find(x=>x.id===t.id).fields[0];
  const copied=M.cloneFields([saved])[0];assert.deepEqual(copied.uploadRules.image,{formats:['.png'],maxCount:3,maxSizeMb:4});
});
test('新组合配置固定文本并仅接受一种上传；旧双上传在填报和整份模板保存时保留',()=>{
  for(const kinds of [['text'],['file','image'],['text','file','image']]){
    const f=field('anyfill',{anyFillKinds:kinds,anyFillFormats:{file:'PDF',image:'PNG'}});
    assert.match(M.anyFillConfig(f,{requireText:true}).errors[0],/选择一种上传方式/);
  }
  const f=field('anyfill',{anyFillKinds:['text','image'],anyFillFormats:{image:'PNG'}});
  assert.deepEqual(M.anyFillConfig(f,{requireText:true}).errors,[]);
  assert.equal(M.validateAnyFill(f,{text:'已填写'}).ok,true);
  assert.equal(M.validateAnyFill(f,{image:[file('a.png')]}).ok,true);
  assert.equal(M.validateAnyFill(f,{file:[file('a.pdf')]}).ok,false);
  const old={...f,anyFillKinds:['file','image'],anyFillFormats:{file:'PDF',image:'PNG'}};
  const s=M.seedTemplates(),t=s.templates[0];
  const saved=M.saveSpec(s,{...t,fields:[old]}).templates.find(x=>x.id===t.id).fields[0];
  assert.deepEqual(saved.anyFillKinds,['file','image']);
  assert.equal(M.validateAnyFill(saved,{text:'说明'}).ok,false);
  assert.equal(M.validateAnyFill(saved,{image:[file('a.png')]}).ok,true);
  assert.equal(M.validateAnyFill(saved,{file:[file('a.pdf')]}).ok,true);
});
