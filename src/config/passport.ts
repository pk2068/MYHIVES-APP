import passport from 'passport';
import config from './index.js';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { IUsersAttributes, Users } from '../database/models-ts/users.js';

import { UserService } from '../services/user-service.js';
import { UserRetrievedDTO } from '../services/dto/user-service.dto.js';
import { UserRepository } from '../repositories/implementations/user-repository.js';

const userService = new UserService(new UserRepository());

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      callbackURL: config.googleCallbackUrl,
      scope: ['profile', 'email'],
    },
    async (_accessToken, _refreshToken, profile, done) => {
      try {

        const currentUser: UserRetrievedDTO = await userService.handleGoogleUser({ id: profile.id, emails: profile.emails, displayName: profile.displayName });
        currentUser.username += '= logged in with Google';
        return done(null, currentUser);
      } catch (error) {
        return done(error as Error, undefined);
      }
    }
  ) // end of strategy
);

export default passport;
