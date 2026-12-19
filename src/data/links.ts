/** Everything the home page says about me, in one place. */

export const profile = {
  name: "Trey Hakanson",
  title: "Fullstack Software Engineer",
};

export type SocialIcon = "linkedin" | "github";

export interface SocialLink {
  label: string;
  href: string;
  icon: SocialIcon;
}

export const socialLinks: SocialLink[] = [
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/trey-hakanson/",
    icon: "linkedin",
  },
  {
    label: "GitHub",
    href: "https://github.com/treyhakanson",
    icon: "github",
  },
];

export interface AppLink {
  title: string;
  subtitle: string;
  href: string;
  /** Either an emoji or an image under public/. */
  emoji?: string;
  image?: string;
}

export const appLinks: AppLink[] = [
  {
    title: "Photo Galleries",
    subtitle: "Collections of photographs I've taken over the years.",
    href: "/photography",
    emoji: "📸",
  },
  {
    title: "Word Work",
    subtitle: "A digital whiteboard built for my sister's classroom.",
    href: "/wordwork.html",
    image: "/assets/touch-icons/wordwork-touch-icon-ipad.png",
  },
  {
    title: "Sight Words",
    subtitle: "Spoken words for my sister's classroom.",
    href: "/sightwords.html",
    image: "/assets/touch-icons/sightwords-touch-icon-ipad.png",
  },
  {
    title: "Habit Tracker",
    subtitle: "A simple habit tracker.",
    href: "/habit-tracker",
    image: "/assets/habittracker.png",
  },
];
