import vanilla from '../data/trainer.json' with {type:'json'};
import creative from '../data/creative.json' with {type:'json'};
import stations from '../data/stations.json' with {type:'json'};
import textureMap from '../data/textures.json' with {type:'json'};
import type {Recipe} from './engine';
import {COLORS,SPECIAL,SPECIAL_ITEMS} from './special.ts';
import {isSpeedrunning} from './preferences.ts';

type Ingredient = string | string[];
type RawRecipe = {
 type:string; pattern?:string[]; key?:Record<string,Ingredient>; ingredients?:Ingredient[];
 result?:{id?:string,count?:number}; target?:Ingredient; dye?:Ingredient; banner?:string;
 input?:Ingredient; material?:Ingredient; source?:Ingredient; back?:Ingredient;
 front?:Ingredient; left?:Ingredient; right?:Ingredient; map?:Ingredient;
};
const strip=(s:string)=>s.replace(/^minecraft:/,'');
const tags=vanilla.tags as Record<string,(string|{id:string,required?:boolean})[]>;
function expand(ingredient:Ingredient):string[]{
 if(Array.isArray(ingredient))return [...new Set(ingredient.flatMap(expand))];
 if(!ingredient.startsWith('#'))return [strip(ingredient)];
 const tag=tags[strip(ingredient.slice(1))];
 if(!tag)throw Error('Missing crafting ingredient tag '+ingredient);
 return [...new Set(tag.flatMap(value=>expand(typeof value==='string'?value:value.id)))];
}
export type Lang='en'|'no';
export const languages=vanilla.languages as Record<Lang,Record<string,string>>;
export const version=vanilla.version;
const creativeVariants=(creative as {variants?:Record<string,{key:string,name:string,potion?:string}>}).variants??{};
const potionVariants=new Map(Object.entries(creativeVariants).flatMap(([id,variant])=>
 variant.potion?[[id.split('#')[0]+':'+variant.potion,id]]:[],
));
function potionIcon(id:string,potion?:string){
 return potion?potionVariants.get(id+':'+potion)??id:id;
}
export function itemName(id:string,lang:Lang):string{
 const entry=creativeVariants[id];
 if(entry)return languages[lang][entry.key]||entry.name;
 const [base,variant]=id.split('#');
 const name=languages[lang]['item.minecraft.'+base]||languages[lang]['block.minecraft.'+base]||base.replaceAll('_',' ');
 return name+(variant?' ('+variant.replaceAll('_',' ')+')':'');
}

const recipesById = Object.entries(vanilla.recipes).map(([id,raw]):Recipe=>{
 const r=raw as RawRecipe;
 const type=strip(r.type).replace(/^crafting_/,'');
 let special:Recipe['special'],note:string|undefined,pattern:Recipe['pattern'],shapeless=true;
 let output=r.result?.id && strip(r.result.id),count=r.result?.count??1;
 switch(type){
 case 'shaped':
  shapeless=false;
  pattern=r.pattern!.map(row=>[...row].map(c=>c===' '?null:expand(r.key![c])));
  break;
 case 'shapeless':{
  const list=r.ingredients!.map(expand);
  pattern=Array.from({length:Math.ceil(list.length/3)},(_,i)=>list.slice(i*3,i*3+3));
  break;
 }
 case 'transmute':
  if(id==='map_cloning'){
   special=id;
   output='filled_map#copy';count=2;note='Copy one filled map or explorer map using one or more empty maps.';
  }
  pattern=[[id==='map_cloning'?['filled_map#scale0',...expand(r.input!).filter(i=>i!=='filled_map')]:expand(r.input!).filter(input=>input!==output),expand(r.material!)]];
  break;
 case 'dye':
  special='armor_dye';output+='#dyed';
  pattern=[[expand(r.target!),expand(r.dye!)]];
  note='Use one or more dyes with one item of the requested type.';
  break;
 case 'special_bannerduplicate':{
  const banner=strip(r.banner!);
  special='banner_duplicate';output=banner+'#patterned';
  pattern=[[[output],[banner]]];
  note=SPECIAL.banner_duplicate.note;
  break;
 }
 case 'special_bookcloning':
  special='book_cloning';output='written_book#copy';
  pattern=[[['written_book#original','written_book#copy'],expand(r.material!)]];
  note=SPECIAL.book_cloning.note;
  break;
 case 'decorated_pot':
  shapeless=false;
  pattern=[[null,expand(r.back!),null],[expand(r.left!),null,expand(r.right!)],[null,expand(r.front!),null]];
  break;
 case 'imbue':{
  shapeless=false;
  const material=expand(r.material!);
  pattern=[[material,material,material],[material,expand(r.source!),material],[material,material,material]];
  break;
 }
 default:{
  const example=SPECIAL[id as keyof typeof SPECIAL];
  if(!example)throw Error('Missing special recipe support: '+id);
  special=id;pattern=example.pattern.map(row=>row.map(cell=>cell&&[...cell]));shapeless=example.shapeless;
  output=example.output;count=example.count;note=example.note;
 }
 }
 if(!output)throw Error('Missing crafting output for '+id);
 const ingredients:Recipe['ingredients']=[];
 for(const a of pattern.flat()){
  if(!a)continue;
  const found=ingredients.find(i=>i.alternatives.join()===a.join());
  if(found)found.quantity++;
  else ingredients.push({alternatives:a,quantity:1});
 }
 return {id,output,count,special,note,speedrunning:isSpeedrunning(output),names:{en:itemName(output,'en'),no:itemName(output,'no')},pattern,shapeless,ingredients,difficulty:Math.min(3,Math.max(1,Math.ceil(pattern.flat().filter(Boolean).length/3)))};
});
export const recipes:Recipe[]=recipesById;
const colorPrefix=new RegExp('^('+COLORS.join('|')+')_');
const whiteOutputs=new Set(recipes.filter(r=>r.output.startsWith('white_')).map(r=>r.output));
const dyeItems=new Set(COLORS.map(color=>color+'_dye'));

function colorFamily(id:string){
 return id.split('#')[0].replace(colorPrefix,'').replace(/^stained_glass/,'glass');
}

// Normalize the question pool only. Exact-color recipes stay available in the Recipe Book.
export const questionRecipes=recipes.filter(recipe=>{
 const {output,ingredients}=recipe;
 if(dyeItems.has(output))return true;
 if(!output.startsWith('white_')&&colorPrefix.test(output)&&
    whiteOutputs.has(output.replace(colorPrefix,'white_')))return false;
 if(recipe.special==='armor_dye')return false;
 const usesDye=ingredients.some(i=>i.alternatives.every(id=>dyeItems.has(id)));
 const usesBase=ingredients.some(i=>i.alternatives.some(id=>colorFamily(id)===colorFamily(output)));
 return !(usesDye&&usesBase);
});
export const itemIds=[...new Set([...Object.values(creative.tabs).flat(),...SPECIAL_ITEMS,...recipes.flatMap(r=>r.ingredients.flatMap(i=>i.alternatives))])];
export const creativeTabs=Object.entries(creative.tabs).filter(([id])=>id!=='search').map(([id,items])=>({id,items:[...new Set(items)]}));
const stationNames: Record<string,string> = {
 stonecutting:'Stonecutter', smelting:'Furnace', blasting:'Blast Furnace', smoking:'Smoker',
 campfire_cooking:'Campfire', smithing_trim:'Smithing Table', smithing_transform:'Smithing Table', brewing:'Brewing Stand',
};
type StationIngredient = Ingredient | {item:string,potion_contents?:{potions:string}};
type StationRecipe = {
 type:string; result?:{id:string,count?:number};
 output?:{id:string,components:{'minecraft:potion_contents'?:{potion:string}}};
 ingredient?:Ingredient; template?:Ingredient; base?:Ingredient; addition?:Ingredient;
 input?:StationIngredient; reagent?:StationIngredient;
};
export const stationRecipes = Object.entries(stations).map(([id,raw])=>{
 const r=raw as StationRecipe;
 const result=r.result??r.output;
 const potionId=r.output?.components['minecraft:potion_contents']?.potion;
 const potion=potionId&&strip(potionId);
 const output=result ? strip(result.id) : expand(r.template!)[0];
 const inputs=[r.ingredient,r.template,r.base,r.addition,r.input,r.reagent].filter(i=>i!==undefined);
 return {
  id, output, resultIcon:potionIcon(output,potion), count:r.result?.count??1,
  station:stationNames[strip(r.type)], potion,
  trim:!result, inputs:inputs.map(i=>typeof i==='object'&&!Array.isArray(i)
   ? {items:expand(i.item),potion:i.potion_contents&&strip(i.potion_contents.potions)}
   : {items:expand(i),potion:undefined}),
 };
});
const catalogKey=(id:string)=>id.includes('#creative_')?id:id.split('#')[0];
export function orderedSections<T>(items:T[], itemId:(item:T)=>string) {
 const byItem = new Map<string,T[]>();
 for (const item of items) {
  const id = catalogKey(itemId(item));
  const group = byItem.get(id);
  if (group) group.push(item);
  else byItem.set(id,[item]);
 }
 const listed = new Set<string>();
 const sections = creativeTabs.map(tab=>{
  const emitted=new Set<string>();
  const entries=tab.items.flatMap(id=>[id.split('#')[0],id].flatMap(key=>{
   if(emitted.has(key))return [];
   emitted.add(key);
   listed.add(key);
   return byItem.get(key)??[];
  }));
  return {id:tab.id,items:entries};
 }).filter(tab=>tab.items.length);
 const remaining = items.filter(item=>!listed.has(catalogKey(itemId(item))));
 if (remaining.length) sections.push({id:'unlisted',items:remaining});
 return sections;
}
const tabKeys:Record<string,string>={
 building_blocks:'buildingBlocks',colored_blocks:'coloredBlocks',natural_blocks:'natural',functional_blocks:'functional',
 redstone_blocks:'redstone',tools_and_utilities:'tools',food_and_drinks:'foodAndDrink',spawn_eggs:'spawnEggs',op_blocks:'op',
};
export const creativeName=(id:string,lang:Lang)=>id==='unlisted'?'Items outside creative tabs'
 : languages[lang]['itemGroup.'+(tabKeys[id]??id)]||languages.en['itemGroup.'+(tabKeys[id]??id)]||id.replaceAll('_',' ');
const creativeItems=new Set(creativeTabs.flatMap(tab=>tab.items));
export const browseSections=[...creativeTabs,{id:'unlisted',items:itemIds.filter(id=>!creativeItems.has(id))}];
export function texture(id:string){const base=id.split('#')[0];const manifests=textureMap as Record<string,string>;const file=manifests[id]??manifests[base];return file?`${import.meta.env?.BASE_URL||'./'}assets/${file}`:'';}
