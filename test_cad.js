const assert=require('node:assert/strict')
const fs=require('node:fs')
const C=require('./cad')
const M=require('./metric_flow')
const G=require('./geometry')
function convert(doc,unit=doc.unit){
 const map=new Map(doc.groups.map(g=>[g.name,C.guess(g.name)]))
 return C.convert(doc,map,unit,'Sample')
}
const fixture=fs.readFileSync(__dirname+'/examples/warehouse-24x16.dxf','utf8')
const doc=C.parse(fixture)
assert.equal(doc.groups.find(g=>g.name==='注释').skipped,1)
assert.equal(doc.groups.find(g=>g.name==='货架').count,12)
assert.equal(doc.shapes.length,17)
const {plan,rounded}=convert(doc)
assert.equal(rounded,0)
assert.equal(plan.w,240);assert.equal(plan.d,160)
assert.equal(plan.items.length,16)
assert.equal(G.metrics(plan).slots,72)
const gate=plan.items.find(o=>o.type==='inlet')
assert.equal(gate.x,20);assert.equal(gate.y,145)
const result=M.schedule(M.analyse(plan,12),3)
assert.equal(result.trips.length,60)
assert.equal(M.at(result,result.ticks).dispatches,30)
console.log('Mixed entities:',result.capacity,result.metres,result.ticks/4)
plan.items[0].levels=5
plan.items[0].h=63
plan.h=83
for(const unit of [4,5,6]){
 const source=C.write(plan,unit), parsed=C.parse(source)
 assert.equal(parsed.unit,unit)
 assert.deepEqual(convert(parsed).plan,plan)
 assert.throws(()=>convert(parsed,0))
 const damaged=source.replace(/\s+90\r\n4\r\n/,'\r\n 90\r\n5\r\n')
 assert.throws(()=>convert(C.parse(damaged)))
 if(process.argv[2])fs.writeFileSync(process.argv[2]+'/roundtrip-'+unit+'.dxf',source)
}
assert.throws(()=>C.parse('AutoCAD Binary DXF\0'))
assert.throws(()=>C.parse('0\nSECTION\n2\nENTITIES'))
assert.throws(()=>C.convert(doc,new Map(),4,'Sample'))
const testLW=body=>C.parse('0\nSECTION\n2\nENTITIES\n0\nLWPOLYLINE\n90\n4\n70\n1\n'+body+'0\nENDSEC\n0\nEOF\n')
const rect='10\n0\n20\n0\n10\n1\n20\n0\n10\n1\n20\n1\n10\n0\n20\n1\n'
assert.equal(testLW(rect).shapes.length,1)
for(const body of [rect+'42\n1\n',rect.replace('10\n1','10\n2'),rect+'67\n1\n',rect+'230\n-1\n']){
 assert.equal(testLW(body).shapes.length,0)
}
console.log('DXF tests passed')
