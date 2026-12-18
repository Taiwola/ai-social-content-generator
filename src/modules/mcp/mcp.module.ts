import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { McpService } from "./mcp.service";
import { PostsModule } from "../posts/posts.module";
import { McpController } from "./mcp.controller";

@Module({
    imports: [UsersModule, PostsModule],
    controllers: [McpController],
    providers: [McpService],
    exports: [McpService]
})
export class McpModule { }
