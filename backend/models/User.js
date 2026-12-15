const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true
    },
    email: {
      type: String,
      required: true,
      unique: true
    },
    password: {
      type: String,
      required: true
    },
    role: {
      type: String,
      enum: ["user", "gros", "commercial", "admin", "super_admin", "superviseur"],
      default: 'user'
    },
    phone: {
      type: String,
      default: ""
    },
    address: {
      type: String,
      default: ""
    },
    fiscalId: {
      type: String,
      default: ""
    },
    accountStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending"
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "approved"
    },
    approvedAt: {
      type: Date,
      default: null
    },
    telegramChatId: {
  type: String,
  default: null
},
    
  },
  { timestamps: true }
);

const User = mongoose.model('User', UserSchema);

module.exports = User;
