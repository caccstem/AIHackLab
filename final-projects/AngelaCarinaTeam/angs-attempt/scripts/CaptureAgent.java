import java.lang.instrument.*;
import java.security.ProtectionDomain;
import org.objectweb.asm.*;
public class CaptureAgent {
 public static void premain(String args, Instrumentation instrumentation) {
  instrumentation.addTransformer(new ClassFileTransformer(){
   public byte[] transform(ClassLoader loader,String name,Class<?> type,ProtectionDomain domain,byte[] bytes){
    boolean renderer="net/minecraft/client/renderer/GameRenderer".equals(name);
    if(!renderer)return null;
    ClassReader reader=new ClassReader(bytes);
    ClassWriter writer=new ClassWriter(reader,ClassWriter.COMPUTE_MAXS);
    reader.accept(new ClassVisitor(Opcodes.ASM9,writer){
     public MethodVisitor visitMethod(int access,String method,String signature,String generic,String[] exceptions){
      var visitor=super.visitMethod(access,method,signature,generic,exceptions);
      if(!method.equals("render")||!signature.equals("()V"))return visitor;
      return new MethodVisitor(Opcodes.ASM9,visitor){
       public void visitInsn(int opcode){
        if(opcode==Opcodes.RETURN)visitMethodInsn(Opcodes.INVOKESTATIC,"CaptureScreen","capture","()V",false);
        super.visitInsn(opcode);
       }
      };
     }
    },0);
    return writer.toByteArray();
   }
  });
 }
}
