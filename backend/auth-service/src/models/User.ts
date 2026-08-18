import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IUser extends Document {
  _id: Types.ObjectId;
  userId: string;
  email: string;
  name: string;
  picture: string;
  isRootUser: boolean;
  roleIds: Types.ObjectId[];
  groupIds: Types.ObjectId[];
}

const UserSchema = new Schema<IUser>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true },
    name: { type: String, required: true },
    picture: { type: String, default: '' },
    isRootUser: { type: Boolean, default: false },
    roleIds: [{ type: Schema.Types.ObjectId, ref: 'Role' }],
    groupIds: [{ type: Schema.Types.ObjectId, ref: 'Group' }],
  },
  { timestamps: true }
);

export const UserModel = mongoose.model<IUser>('User', UserSchema);
