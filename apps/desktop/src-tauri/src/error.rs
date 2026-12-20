use serde::{ser::SerializeStruct, Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("{0}")]
    Invalid(&'static str),
    #[error("An account with that email already exists on this computer.")]
    EmailTaken,
    #[error("Wrong email or password.")]
    Credentials,
    #[error("Too many attempts. Try again in {0} seconds.")]
    Locked(i64),
    #[error("Please sign in first.")]
    SignedOut,
    #[error("Enter the parent PIN first.")]
    ParentLocked,
    #[error("Connect to the internet and try again.")]
    Offline,
    #[error("Cloud features are not set up in this installation.")]
    CloudDisabled,
    #[error("Something went wrong on this computer. Please restart the app.")]
    Internal(String),
}

impl Error {
    pub fn code(&self) -> &'static str {
        match self {
            Error::Invalid(_) => "invalid",
            Error::EmailTaken => "email_taken",
            Error::Credentials => "credentials",
            Error::Locked(_) => "locked",
            Error::SignedOut => "signed_out",
            Error::ParentLocked => "parent_locked",
            Error::Offline => "offline",
            Error::CloudDisabled => "cloud_disabled",
            Error::Internal(_) => "internal",
        }
    }
}

impl Serialize for Error {
    fn serialize<S: Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        let mut s = serializer.serialize_struct("Error", 2)?;
        s.serialize_field("code", self.code())?;
        s.serialize_field("message", &self.to_string())?;
        s.end()
    }
}

impl From<rusqlite::Error> for Error {
    fn from(e: rusqlite::Error) -> Self {
        Error::Internal(e.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;
