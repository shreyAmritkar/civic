package com.civictrack.exception;

public class InvalidRefreshException extends RuntimeException {
    public InvalidRefreshException() {
        super("Session expired");
    }
}