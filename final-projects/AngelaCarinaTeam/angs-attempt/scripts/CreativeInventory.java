import java.util.*;
import java.util.stream.*;
import net.minecraft.*;
import net.minecraft.server.*;
import net.minecraft.server.packs.*;
import net.minecraft.server.packs.resources.*;
import net.minecraft.server.packs.repository.PackSource;
import net.minecraft.resources.*;
import net.minecraft.core.*;
import net.minecraft.core.registries.*;
import net.minecraft.world.item.*;
import net.minecraft.world.flag.*;

class CreativeInventory {
 public static void main(String[] args) {
  SharedConstants.tryDetectVersion();
  Bootstrap.bootStrap();
  var vanilla = new VanillaPackResourcesBuilder().pushJarResources().exposeNamespace("minecraft")
   .build(new PackLocationInfo("vanilla", net.minecraft.network.chat.Component.literal("Vanilla"), PackSource.BUILT_IN, Optional.empty()));
  try(var manager = new MultiPackResourceManager(PackType.SERVER_DATA, List.of(vanilla.fullResources()))) {
   var builtins = RegistryAccess.fromRegistryOfRegistries(BuiltInRegistries.REGISTRY);
   var tags = net.minecraft.tags.TagLoader.loadTagsForExistingRegistries(manager, builtins);
   var updated = net.minecraft.tags.TagLoader.buildUpdatedLookups(builtins, tags);
   var world = RegistryDataLoader.load(manager, updated, RegistryDataLoader.WORLD_REGISTRIES, Runnable::run).join();
   var lookup = HolderLookup.Provider.create(Stream.concat(updated.stream(), world.listRegistries()));
   tags.forEach(tag -> tag.apply());
   BuiltInRegistries.DATA_COMPONENT_INITIALIZERS.build(lookup).forEach(components -> components.apply());
   CreativeModeTabs.tryRebuildTabContents(FeatureFlags.DEFAULT_FLAGS, true, lookup);
   for (var tab : CreativeModeTabs.tabs()) {
    var name = BuiltInRegistries.CREATIVE_MODE_TAB.getKey(tab);
    for (var stack : tab.getDisplayItems()) {
     var id = BuiltInRegistries.ITEM.getKey(stack.getItem());
     System.out.println("TAB\t" + name.getPath() + "\t" + id.getPath());
    }
   }
   for (var item : BuiltInRegistries.ITEM) {
    var stack = item.getDefaultInstance();
    System.out.println("ITEM\t" + BuiltInRegistries.ITEM.getKey(item).getPath() + "\t" + stack.getMaxStackSize() + "\t" + stack.getMaxDamage());
   }
  }
 }
}
