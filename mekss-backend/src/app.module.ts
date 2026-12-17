import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AnprModule } from './anpr/anpr.module';
import { AssemblyModule } from './assembly/assembly.module';
import { CoreModule } from './core/core.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    CoreModule,
    AnprModule,
    // General assemblies (سامانه مجامع): switched on/off at runtime from the admin panel.
    AssemblyModule,
  ],
})
export class AppModule {}
