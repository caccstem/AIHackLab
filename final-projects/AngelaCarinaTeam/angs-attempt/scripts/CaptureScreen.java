import java.nio.file.*;
import java.util.*;
import net.minecraft.client.*;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.*;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.core.component.DataComponents;
import net.minecraft.resources.Identifier;
import net.minecraft.world.item.DyeColor;
import net.minecraft.world.item.component.DyedItemColor;
import net.minecraft.world.level.block.entity.BannerPatternLayers;
import net.minecraft.world.level.block.entity.BannerPatterns;
import net.minecraft.network.chat.Component;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.CreativeModeTabs;
import net.minecraft.network.chat.contents.TranslatableContents;
public class CaptureScreen extends Screen {
 private static CaptureScreen screen;
 private final List<ItemStack> items=new ArrayList<>();
 private int frame, page, written, cols, rows;
 private boolean done;
 CaptureScreen() {
  super(Component.literal("Inventory icon capture"));
  try {
   var lookup=CreativeInventory.loadTabs();
   var names=new ArrayList<String>();
   for(var item:BuiltInRegistries.ITEM){
    var stack=item.getDefaultInstance();
    if(stack.isEmpty())continue;
    names.add(BuiltInRegistries.ITEM.getKey(item).getPath());
    items.add(stack);
   }
   var tabs=new ArrayList<String>();
   var variants=new ArrayList<String>();
   for(var tab:CreativeModeTabs.tabs()){
    var tabId=BuiltInRegistries.CREATIVE_MODE_TAB.getKey(tab).getPath();
    for(var stack:tab.getDisplayItems()){
     if(stack.isEmpty())continue;
     var base=BuiltInRegistries.ITEM.getKey(stack.getItem()).getPath();
     int index=names.indexOf(base);
     if(!ItemStack.isSameItemSameComponents(items.get(index),stack)){
      index=-1;
      for(int i=0;i<items.size();i++){
       if(ItemStack.isSameItemSameComponents(items.get(i),stack)){index=i;break;}
      }
      if(index==-1){
       index=items.size();
       var id=base+"#creative_"+index;
       names.add(id);
       items.add(stack.copy());
       var component=stack.getHoverName();
       var key=component.getContents() instanceof TranslatableContents tr ? tr.getKey() : "";
       var potion=stack.get(DataComponents.POTION_CONTENTS);
       var potionId=potion==null ? "" : potion.potion().flatMap(holder->holder.unwrapKey())
        .map(resource->resource.identifier().getPath()).orElse("");
       variants.add(id+"\t"+key+"\t"+component.getString()+"\t"+potionId);
      }
     }
     tabs.add(tabId+"\t"+names.get(index));
    }
   }
   var border=lookup.lookupOrThrow(Registries.BANNER_PATTERN).getOrThrow(BannerPatterns.BORDER);
   for(var color:DyeColor.values()){
    var base=color.getName()+"_banner";
    var banner=stack(base);
    var accent=color==DyeColor.WHITE ? DyeColor.BLUE : DyeColor.WHITE;
    banner.set(DataComponents.BANNER_PATTERNS,new BannerPatternLayers(List.of(new BannerPatternLayers.Layer(border,accent))));
    names.add(base+"#patterned");
    items.add(banner);
   }
   var shield=stack("shield");
   shield.set(DataComponents.BASE_COLOR,DyeColor.WHITE);
   shield.set(DataComponents.BANNER_PATTERNS,new BannerPatternLayers(List.of(new BannerPatternLayers.Layer(border,DyeColor.BLUE))));
   names.add("shield#decorated");
   items.add(shield);
   for(var base:List.of("leather_helmet","leather_chestplate","leather_leggings","leather_boots","leather_horse_armor","wolf_armor")){
    var armor=stack(base);
    armor.set(DataComponents.DYED_COLOR,new DyedItemColor(DyeColor.RED.getTextureDiffuseColor()));
    names.add(base+"#dyed");
    items.add(armor);
   }
   Files.write(Path.of("icons.txt"),names);
   Files.write(Path.of("tabs.tsv"),tabs);
   Files.write(Path.of("variants.tsv"),variants);
  }catch(Exception e){throw new RuntimeException(e);}
 }
 private static ItemStack stack(String id){
  return BuiltInRegistries.ITEM.getValue(Identifier.withDefaultNamespace(id)).getDefaultInstance();
 }
 public void extractRenderState(GuiGraphicsExtractor gui,int mouseX,int mouseY,float delta){
  gui.fill(0,0,width,height,0xff000000);
  cols=Math.min(width/40,8);rows=Math.min(height/20,8);
  if(cols*rows==0)return;
  gui.fill(cols*20,0,cols*40,height,0xffffffff);
  for(int i=0;i<Math.min(cols*rows,items.size()-page*cols*rows);i++){
   var item=items.get(page*cols*rows+i);
   gui.item(item,2+i%cols*20,2+i/cols*20,i);
   gui.item(item,2+i%cols*20+cols*20,2+i/cols*20,i);
  }
 }
 public static void capture(){
  var mc=Minecraft.getInstance();
  if(screen==null){
   if(mc.gui.overlay()!=null || !(mc.gui.screen() instanceof TitleScreen))return;
   screen=new CaptureScreen();
   mc.gui.setScreen(screen);
   return;
  }
  if(screen.cols*screen.rows==0||screen.done)return;
  if(++screen.frame<5)return;
  screen.frame=0;
  int index=screen.written;
  int columns=screen.cols, rows=screen.rows;
  boolean last=(screen.page+1)*columns*rows>=screen.items.size();
  Screenshot.takeScreenshot(mc.gameRenderer.mainRenderTarget(),image->{
   try(image){
    image.writeToFile(Path.of("sheet-"+index+".png"));
    Files.writeString(Path.of("layout.txt"),columns+" "+rows+" "+screen.width+" "+screen.height);
   }catch(Exception e){e.printStackTrace();}
   if(last)mc.execute(mc::stop);
  });
  screen.written++;
  screen.page++;
  screen.done=last;
 }
}
