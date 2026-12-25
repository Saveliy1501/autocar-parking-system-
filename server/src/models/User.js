import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Логин обязателен'],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: [3, 'Логин — минимум 3 символа'],
      maxlength: [32, 'Логин — максимум 32 символа'],
      match: [/^[a-z0-9_.-]+$/, 'Логин может содержать только латиницу, цифры и символы _ . -'],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 120,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Некорректный e-mail'],
    },
    displayName: { type: String, trim: true, maxlength: 80 },
    passwordHash: { type: String, select: false },
    googleId: { type: String, index: true, sparse: true },
    avatar: { type: String },
    role: { type: String, enum: ['admin', 'operator'], default: 'operator' },
    provider: { type: String, enum: ['local', 'google'], default: 'local' },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

userSchema.methods.setPassword = async function setPassword(password) {
  this.passwordHash = await bcrypt.hash(password, 10);
};

userSchema.methods.checkPassword = function checkPassword(password) {
  if (!this.passwordHash) return Promise.resolve(false);
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    username: this.username,
    email: this.email,
    displayName: this.displayName || this.username,
    avatar: this.avatar,
    role: this.role,
    provider: this.provider,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
    lastLoginAt: this.lastLoginAt,
  };
};

export const User = mongoose.model('User', userSchema);
