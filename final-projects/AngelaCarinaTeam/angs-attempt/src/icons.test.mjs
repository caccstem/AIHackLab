import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recipes,itemIds,itemName,texture,version,creativeTabs,browseSections,stationRecipes,orderedSections} from './data.ts';
import creative from '../data/creative.json' with {type:'json'};
import trainer from '../data/trainer.json' with {type:'json'};
const audit=JSON.parse(readFileSync(new URL('../data/icon-audit.json',import.meta.url),'utf8'));

test('the 26.3 catalog retains every extracted recipe and keeps other stations outside questions',()=>{
 assert.equal(version,'26.3');
 assert.deepEqual(recipes.map(r=>r.id),Object.keys(trainer.recipes));
 assert.equal(recipes.length,1266);
 assert.equal(stationRecipes.length,776);
 assert.ok(stationRecipes.every(r=>r.station));
 const potion=stationRecipes.find(r=>r.station==='Brewing Stand'&&r.potion==='strength');
 assert.ok(potion.resultIcon.includes('#creative_'));
 assert.ok(audit.rendered[potion.resultIcon]);
 assert.ok(recipes.some(r=>r.output==='poplar_planks'));
 assert.ok(!recipes.some(r=>r.id==='baked_potato'));
});

test('creative browsing keeps client tab order, item order, and items listed in multiple tabs',()=>{
 const expected=Object.entries(creative.tabs).filter(([id])=>id!=='search');
 assert.deepEqual(creativeTabs.map(t=>t.id),expected.map(([id])=>id));
 for(const [id,items] of expected) assert.deepEqual(browseSections.find(t=>t.id===id).items,[...new Set(items)]);
 assert.ok(browseSections.filter(t=>t.items.includes('ender_eye')).length>=2);
 assert.ok(browseSections.some(t=>t.items.includes('wheat')));
 const ordered=orderedSections(recipes,r=>r.output);
 assert.deepEqual(new Set(ordered.flatMap(t=>t.items)),new Set(recipes));
});

test('crimson planks use the official stem and hyphae alternatives and consistent inventory icons',()=>{
 const r=recipes.find(r=>r.id==='crimson_planks');
 assert.equal(r.count,4);
 assert.deepEqual(r.ingredients[0].alternatives,['crimson_stem','stripped_crimson_stem','crimson_hyphae','stripped_crimson_hyphae']);
 assert.equal(itemName('crimson_stem','en'),'Crimson Stem');
 for(const id of [...r.ingredients[0].alternatives,r.output]){
  const a=audit.rendered[id];
  assert.equal(a.kind,'game-renderer');
  const [x0,y0,x1,y1]=a.bounds;
  assert.ok((y1-y0)/(x1-x0)<1.6,id);
 }
});

test('all displayed game stacks resolve to square rendered icons',()=>{
 assert.equal(audit.version,version);
 for(const id of itemIds){
  const src=texture(id);
  assert.match(src,/assets\/icons\//,id);
  const bytes=readFileSync(new URL('../public/assets/'+src.split('/assets/')[1],import.meta.url));
  assert.equal(bytes.readUInt32BE(16),64,id);
  assert.equal(bytes.readUInt32BE(20),64,id);
 }
 assert.notEqual(texture('shield#decorated'),texture('shield'));
 assert.notEqual(texture('white_banner#patterned'),texture('white_banner'));
 assert.equal(texture('not_a_minecraft_item'),'');
});
