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
 static HolderLookup.Provider loadTabs() {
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
   return lookup;
  }
 }
}
