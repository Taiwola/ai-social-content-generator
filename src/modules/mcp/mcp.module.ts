import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { McpService } from "./mcp.service";

@Module({
    imports: [UsersModule],
    providers: [McpService],
    exports: [McpService]
})
export class McpModule {}
