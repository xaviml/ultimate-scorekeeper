import { z } from 'zod';
import { signInEmailMetadataSchema } from './signIn';
import { EMAIL_MAX } from './tournamentLimits';
import { tournamentSchema } from './tournament';

/** The body of inviting someone to organize a tournament. */
export const invitationRequestSchema = z.object({
  email: z.string().trim().toLowerCase().max(EMAIL_MAX).pipe(z.email()),
  /** The app's, to write the email in. */
  language: signInEmailMetadataSchema.shape.language,
});

export type InvitationRequest = z.infer<typeof invitationRequestSchema>;

/** Who organizes a tournament and who has been invited to, as its organizers see them. */
export const tournamentStaffSchema = z.object({
  organizers: z.array(
    z.object({
      id: z.uuid(),
      /** Empty for whoever signed in by email. */
      name: z.string(),
      email: z.string(),
      /** Whether it is whoever asks. */
      you: z.boolean(),
    }),
  ),
  invitations: z.array(z.object({ id: z.uuid(), email: z.string() })),
});

export type TournamentStaff = z.infer<typeof tournamentStaffSchema>;

/** What inviting answers: who there is now, and whether the invitation's email left. */
export const invitationSentSchema = tournamentStaffSchema.extend({ emailSent: z.boolean() });

export type InvitationSent = z.infer<typeof invitationSentSchema>;

/** An invitation as whoever it is for sees it, before accepting. */
export const receivedInvitationSchema = z.object({
  id: z.uuid(),
  tournament: tournamentSchema.pick({ name: true, startsOn: true, endsOn: true, venue: true }),
});

export type ReceivedInvitation = z.infer<typeof receivedInvitationSchema>;
