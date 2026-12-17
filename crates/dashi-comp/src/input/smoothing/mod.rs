//! The pointer drawn evenly with a mouse that reports slowly (trail.rs), and
//! where the compositor hears its reports and draws from it (place.rs).

mod place;
mod trail;

#[cfg(test)]
mod sim;
#[cfg(test)]
mod tests;

pub(crate) use trail::Trail;
