import mongoose, { Schema, Model } from "mongoose";
import { IEducation } from "@/types";

const EducationSchema = new Schema<IEducation>({
  degree: String,
  place: String,
  marks: String,
});

const Education: Model<IEducation> =
  mongoose.models.Education ||
  mongoose.model<IEducation>("Education", EducationSchema);

export default Education;
