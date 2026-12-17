import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { McpService } from "./mcp.service";
import { PostsModule } from "../posts/posts.module";

@Module({
    imports: [UsersModule, PostsModule],
    providers: [McpService],
    exports: [McpService]
})
export class McpModule {}
