use serde::ser::SerializeStruct;
use serde::{Serialize, Serializer};

/// What a command rejects with. The front end receives `{ kind, message }`: it decides what
/// to do from `kind` and shows `message`, so wording can change without changing behaviour.
#[derive(Debug, thiserror::Error, PartialEq)]
pub(crate) enum CommandError {
    /// The service rejected the credentials that were sent.
    #[error("{0}")]
    Unauthorized(String),
    /// The service answered with any other failure status.
    #[error("{message}")]
    Http { status: u16, message: String },
    /// The request never got an answer.
    #[error("{0}")]
    Network(String),
    /// The input or the response was not what the command expects.
    #[error("{0}")]
    Invalid(String),
    /// The operating system, a process, the file system or the credential store failed.
    #[error("{0}")]
    Platform(String),
}

impl CommandError {
    pub(crate) fn from_status(status: reqwest::StatusCode, message: String) -> Self {
        if status == reqwest::StatusCode::UNAUTHORIZED {
            Self::Unauthorized(message)
        } else {
            Self::Http {
                status: status.as_u16(),
                message,
            }
        }
    }

    fn kind(&self) -> &'static str {
        match self {
            Self::Unauthorized(_) => "unauthorized",
            Self::Http { .. } => "http",
            Self::Network(_) => "network",
            Self::Invalid(_) => "invalid",
            Self::Platform(_) => "platform",
        }
    }
}

impl From<reqwest::Error> for CommandError {
    fn from(error: reqwest::Error) -> Self {
        // A body that arrived but does not decode is a bad response, not a missing one.
        if error.is_decode() {
            Self::Invalid(error.to_string())
        } else {
            Self::Network(error.to_string())
        }
    }
}

impl Serialize for CommandError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut error = serializer.serialize_struct("CommandError", 2)?;
        error.serialize_field("kind", self.kind())?;
        error.serialize_field("message", &self.to_string())?;
        error.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use reqwest::StatusCode;
    use serde_json::json;

    #[test]
    fn serialises_as_a_kind_and_the_message_the_user_sees() {
        let cases = [
            (
                CommandError::Unauthorized("Title update failed: 401".into()),
                "unauthorized",
            ),
            (
                CommandError::Http {
                    status: 502,
                    message: "Title update failed: 502".into(),
                },
                "http",
            ),
            (CommandError::Network("timed out".into()), "network"),
            (
                CommandError::Invalid("Unsupported platform: pbe1".into()),
                "invalid",
            ),
            (CommandError::Platform("Unsupported OS".into()), "platform"),
        ];

        for (error, kind) in cases {
            let message = error.to_string();
            assert_eq!(
                serde_json::to_value(&error).unwrap(),
                json!({ "kind": kind, "message": message })
            );
        }
    }

    #[test]
    fn only_a_401_counts_as_unauthorized() {
        assert_eq!(
            CommandError::from_status(StatusCode::UNAUTHORIZED, "no".into()),
            CommandError::Unauthorized("no".into())
        );
        assert_eq!(
            CommandError::from_status(StatusCode::FORBIDDEN, "no".into()),
            CommandError::Http {
                status: 403,
                message: "no".into()
            }
        );
    }
}
