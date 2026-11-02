import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from "@nestjs/common";

export interface AuthUser {
  id: number;
  role: string;
}

export const User = createParamDecorator(
  (key: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as { sub: string; role: string };

    if (!user) {
      throw new UnauthorizedException();
    }

    const authUser: AuthUser = {
      id: Number(user.sub),
      role: user.role,
    };

    return key ? authUser[key] : authUser;
  },
);
