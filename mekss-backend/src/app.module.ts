import { Module } from '@nestjs/common';
import { ConditionalModule, ConfigModule } from '@nestjs/config';
import { AnprModule } from './anpr/anpr.module';
import { AssemblyModule } from './assembly/assembly.module';
import { CoreModule } from './core/core.module';
import { envFlag, FEATURE_FLAGS } from './core/features';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    CoreModule,
    AnprModule,
    // General assemblies (سامانه مجامع): registered only when ASSEMBLIES_ENABLED is on.
    ConditionalModule.registerWhen(AssemblyModule, (env: NodeJS.ProcessEnv) => envFlag(env[FEATURE_FLAGS.assemblies])),
  ],
})
export class AppModule {}
