import { HTTPException } from 'hono/http-exception';
import { ZodError } from 'zod';
import { j } from './jstack';
import { userRouter } from './routers/user-router';
import { jobRouter } from './routers/job-router';
import { resumeRouter } from './routers/resume-router';
import { profileRouter } from './routers/profile-router';
import { atsRouter } from './routers/ats-router';
import { chatRouter } from './routers/chat-router';

const api = j
  .router()
  .basePath('/api')
  .use(j.defaults.cors)
  .onError((error, c) => {
    // Preserve intentional HTTP errors (e.g. the auth middleware's 401) instead
    // of flattening every failure into a 500.
    if (error instanceof HTTPException) {
      return c.json({ message: error.message }, error.status);
    }
    // Procedure input validation (jStack .input(schema)) — a client error.
    if (error instanceof ZodError) {
      return c.json({ message: 'Invalid input', issues: error.issues }, 400);
    }
    console.error(error);
    return c.json(
      {
        message: error.message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      500
    );
  });

const appRouter = j.mergeRouters(api, {
  user: userRouter,
  job: jobRouter,
  profile: profileRouter,
  resume: resumeRouter,
  ats: atsRouter,
  chat: chatRouter
});

export type AppRouter = typeof appRouter;
export default appRouter;
