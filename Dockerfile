FROM tomcat:10.1-jdk21
WORKDIR /app
COPY . .
RUN mkdir -p build/classes
RUN javac -encoding UTF-8 -cp "/usr/local/tomcat/lib/*:src/main/webapp/WEB-INF/lib/*" -d build/classes src/main/java/*.java
RUN mkdir -p dist/WEB-INF/classes
RUN cp -r src/main/webapp/* dist/
RUN cp -r build/classes/* dist/WEB-INF/classes/
RUN rm -rf /usr/local/tomcat/webapps/*
RUN jar -cvf /usr/local/tomcat/webapps/sotsusei.war -C dist .
ENV CATALINA_OPTS="-Xms128m -Xmx256m"
EXPOSE 8080
CMD sh -c "sed -i 's/port=\"8005\"/port=\"-1\"/g' /usr/local/tomcat/conf/server.xml && sed -i \"s/port=\\\"8080\\\"/port=\\\"\${PORT:-8080}\\\"/g\" /usr/local/tomcat/conf/server.xml && exec catalina.sh run"
