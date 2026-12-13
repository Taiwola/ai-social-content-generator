import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Observable } from "rxjs";
import { AuthenticatedRequest } from "./access-token.guard";
import { REQUIRED_SCOPES_KEY } from "../decorator/require-scope.decorator";

@Injectable()
export class ScopesGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector
    ) { }

    canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean> {
        const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
        const scopes = this.reflector.getAllAndOverride<string[]>(
            REQUIRED_SCOPES_KEY,
            [context.getHandler(), context.getClass()],
        ) ?? [];
        if (!request.auth) {
            return false;
        }
        return scopes.every(scope => request.auth?.scope.includes(scope));
    }
}