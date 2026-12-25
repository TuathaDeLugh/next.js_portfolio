import * as Yup from "yup";

export const emailSchema = Yup.object({
  fullname: Yup.string()
    .min(2, "Enter at least 2 characters")
    .max(25, "Shorten your name to 25 characters or fewer")
    .required("Enter your name"),
  email: Yup.string()
    .email("Enter an email address like name@example.com")
    .required("Enter your email address"),
  subject: Yup.string()
    .min(3, "Enter at least 3 characters")
    .required("Enter a subject"),
  details: Yup.string()
    .min(10, "Write at least 10 characters")
    .required("Write your message"),
});

export const loginSchema = Yup.object({
  username: Yup.string()
    .min(2, "Usernames have at least 2 characters")
    .max(25, "Usernames have 25 characters or fewer")
    .required("Enter your username"),
  password: Yup.string()
    .min(3, "Passwords have at least 3 characters")
    .required("Enter your password"),
});

export const projectSchema = Yup.object({
  title: Yup.string()
    .min(2, "Use at least 2 characters")
    .max(25, "Use 25 characters or fewer")
    .required("Enter a title"),
  info: Yup.string()
    .min(5, "Use at least 5 characters")
    .required("Enter a short description"),
  technology: Yup.string()
    .min(3, "Use at least 3 characters")
    .required("Enter at least one technology"),
  github: Yup.string()
    .matches(
      /\//,
      "Enter a full address, such as https://github.com/name/project"
    )
    .required("Enter the link to the code"),
  image: Yup.string().required("Choose an image"),
  summary: Yup.string()
    .min(20, "Write a little more")
    .required("Enter a write-up"),
  livedemo: Yup.string()
    .matches(/\//, "Enter a full address, or / if there isn't one")
    .required("Enter the live demo link, or / if there isn't one"),
  archived: Yup.boolean().optional(),
});

export const upprojectSchema = Yup.object({
  newtitle: Yup.string()
    .min(2, "Use at least 2 characters")
    .max(25, "Use 25 characters or fewer")
    .required("Enter a title"),
  newinfo: Yup.string()
    .min(5, "Use at least 5 characters")
    .required("Enter a short description"),
  newtechnology: Yup.string()
    .min(3, "Use at least 3 characters")
    .required("Enter at least one technology"),
  newgithub: Yup.string()
    .matches(
      /\//,
      "Enter a full address, such as https://github.com/name/project"
    )
    .required("Enter the link to the code"),
  newsummary: Yup.string()
    .min(20, "Write a little more")
    .required("Enter a write-up"),
  newlivedemo: Yup.string()
    .matches(/\//, "Enter a full address, or / if there isn't one")
    .required("Enter the live demo link, or / if there isn't one"),
  newarchived: Yup.boolean().optional(),
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Used to add and to edit a job. Dates are the "YYYY-MM-DD" strings a date input
 * gives, which sort as text, and the end of a current job is the word "Present".
 */
export const experienceSchema = Yup.object({
  orgName: Yup.string()
    .trim()
    .required("Enter the company name")
    .min(2, "The company name needs at least 2 characters")
    .max(50, "Keep the company name to 50 characters or fewer"),
  address: Yup.string()
    .trim()
    .required("Enter the location")
    .min(3, "The location needs at least 3 characters"),
  position: Yup.string()
    .trim()
    .required("Enter your job title")
    .min(2, "The job title needs at least 2 characters")
    .max(50, "Keep the job title to 50 characters or fewer"),
  durationStart: Yup.string()
    .required("Choose a start date")
    .matches(ISO_DATE, "Choose a start date")
    .test(
      "not-future",
      "The start date can't be in the future",
      (start) => !start || start <= new Date().toLocaleDateString("en-CA")
    ),
  durationEnd: Yup.string()
    .required("Choose an end date, or tick “I work here now”")
    .test(
      "date-or-present",
      "Choose an end date, or tick “I work here now”",
      (end) => end === "Present" || ISO_DATE.test(end ?? "")
    )
    .test(
      "after-start",
      "The end date can't be before the start date",
      (end, { parent }) =>
        !end || !parent.durationStart || end === "Present" || end >= parent.durationStart
    ),
  summary: Yup.string()
    .trim()
    .required("Describe what you did")
    .min(10, "Write at least 10 characters about what you did"),
});
