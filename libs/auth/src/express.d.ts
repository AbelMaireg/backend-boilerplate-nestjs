import type { AuthInstance } from './auth-instance.factory.js';

type Session = Awaited<ReturnType<AuthInstance['api']['getSession']>>;

declare global {
  namespace Express {
    interface Request {
      session?: NonNullable<Session>['session'];
      user?: NonNullable<Session>['user'];
    }
  }
}
